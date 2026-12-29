// Six-layer, twelve-head MiniLM sentence encoder. Runs entirely in a dedicated worker.
const width=384, F=Float32Array;
function loadModel(buf,vocab,articles){
  let offset=0;
  const read=n=>{const a=new F(buf,offset,n);offset+=n*4;return a};
  function weights(out,input){
    const scale=read(out), values=new Int8Array(buf,offset,out*input);
    offset+=values.length;
    return {values,scale};
  }
  function linear(input=width,out=width){
    const {values,scale}=weights(out,input), bias=read(out);
    return x=>{
      const y=new F(x.length/input*out);
      for(let a=0,b=0;a<x.length;a+=input){
        for(let j=0,p=0;j<out;j++,p+=input){
          let dot=0;
          for(let k=0;k<input;k+=4) dot+=x[a+k]*values[p+k]+x[a+k+1]*values[p+k+1]+x[a+k+2]*values[p+k+2]+x[a+k+3]*values[p+k+3];
          y[b++]=dot*scale[j]+bias[j];
        }
      }
      return y;
    };
  }
  function norm(){
    const gain=read(width), bias=read(width);
    return (x,residual)=>{
      for(let p=0;p<x.length;p+=width){
        let sum=0,sq=0;
        for(let i=p;i<p+width;i++){
          if(residual)x[i]+=residual[i];
          sum+=x[i];sq+=x[i]*x[i];
        }
        const avg=sum/width, inv=1/Math.sqrt(sq/width-avg*avg+1e-12);
        for(let j=0;j<width;j++)x[p+j]=(x[p+j]-avg)*inv*gain[j]+bias[j];
      }
      return x;
    };
  }
  const word=weights(30522,width), pos=read(256*width), initial=norm();
  const layers=Array.from({length:6},()=>({
    q:linear(),k:linear(),v:linear(),project:linear(),norm1:norm(),
    up:linear(width,1536),down:linear(1536,width),norm2:norm()
  }));
  // The original model bundle has a legacy vector tail. Ignore it.
  if(offset!==23058408 || !articles.length || articles.length%width)throw Error("Invalid guide index");

  function tokenize(text){
    const ids=[101];
    const parts=text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu,'')
      .match(/[\p{L}\p{N}]+|[^\s\p{C}]/gu)||[];
    for(const part of parts){
      const pieces=[];
      for(let start=0;start<part.length;){
        let end=part.length,token;
        for(;end>start;end--){
          const key=(start?'##':'')+part.slice(start,end);
          if(Object.hasOwn(vocab,key)){token=vocab[key];break}
        }
        if(token===undefined){pieces.splice(0,pieces.length,100);break}
        pieces.push(token);start=end;
      }
      ids.push(...pieces);
    }
    return [...ids.slice(0,255),102];
  }
  function embed(query){
    const ids=tokenize(query), n=ids.length;
    let x=new F(n*width);
    for(let i=0;i<n;i++){
      const id=ids[i];
      for(let j=0;j<width;j++)x[i*width+j]=word.values[id*width+j]*word.scale[id]+pos[i*width+j];
    }
    initial(x);
    for(const layer of layers){
      const q=layer.q(x),k=layer.k(x),v=layer.v(x);
      const out=new F(x.length),scores=new F(n);
      for(let head=0;head<width;head+=32){
        for(let row=head;row<x.length;row+=width){
          let max=-Infinity;
          for(let i=0,a=head;i<n;i++,a+=width){
            let dot=0;
            for(let j=0;j<32;j++)dot+=q[row+j]*k[a+j];
            scores[i]=dot/Math.sqrt(32);max=Math.max(max,scores[i]);
          }
          let sum=0;
          for(let i=0;i<n;i++)sum+=scores[i]=Math.exp(scores[i]-max);
          for(let i=0,a=head;i<n;i++,a+=width){
            const w=scores[i]/sum;
            for(let j=0;j<32;j++)out[row+j]+=w*v[a+j];
          }
        }
      }
      x=layer.norm1(layer.project(out),x);
      const inner=layer.up(x);
      for(let j=0;j<inner.length;j++){
        const t=inner[j];
        inner[j]=0.5*t*(1+Math.tanh(0.7978845608*(t+0.044715*t*t*t)));
      }
      x=layer.norm2(layer.down(inner),x);
    }
    const pool=new F(width);
    for(let i=0;i<x.length;i++)pool[i%width]+=x[i];
    const magnitude=Math.hypot(...pool)||1;
    return pool.map(v=>v/magnitude);
  }
  let cachedText,cachedVector;
  return (query,passages)=>{
    if(query!==cachedText){ cachedVector=embed(query); cachedText=query; }
    const pool=cachedVector;
    if(passages) return passages.map(p=>embed(p).reduce((score,v,j)=>score+pool[j]*v,0));
    return Array.from({length:articles.length/width},(_,i)=>{
      let dot=0;
      for(let j=0;j<width;j++)dot+=pool[j]*articles[i*width+j];
      return dot;
    });
  };
}
async function boot(){
  const get=async name=>{
    const response=await fetch('/ai/'+name,{cache:"force-cache"});
    if(!response.ok)throw Error("Download failed");
    return response;
  };
  const hash=new URL(self.location.href).searchParams.get("v");
  const [guides,words,pieces]=await Promise.all([
    get("guides.bin?v="+hash).then(r=>r.arrayBuffer()),
    get("words.json").then(r=>r.json()),
    Promise.all(Array.from({length:6},(_,i)=>get("mini-"+i+".bin").then(r=>r.arrayBuffer())))
  ]);
  const buf=await new Blob(pieces).arrayBuffer();
  if(![23058408,23150568].includes(buf.byteLength))throw Error("Incomplete model");
  if(self.crypto?.subtle){
    const digest=await self.crypto.subtle.digest("SHA-256",guides);
    const actual=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
    if(actual!==hash)throw Error("Stale guide index");
  }
  return loadModel(buf,words,new F(guides));
}
let ready;
self.onmessage=async({data})=>{
  try{
    const encode=await (ready??=boot());
    self.postMessage({id:data.id,scores:encode(data.text,data.passages)});
  }catch(e){ready=null;self.postMessage({id:data.id,error:true})}
};
