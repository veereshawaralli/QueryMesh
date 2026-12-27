"""Export MiniLM and the matching V2 vector matrix. Pass QueryMesh's .querymesh directory."""
import sys, json, hashlib
from pathlib import Path
import numpy as np
from onnx import load, numpy_helper

store = Path(sys.argv[1])
root = Path('public/ai')
model = store/'model/model.onnx'
assert hashlib.sha256(model.read_bytes()).hexdigest()=='6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452'
g = load(model).graph
arrays = {a.name:numpy_helper.to_array(a) for a in g.initializer}
data=bytearray()
def put(x):
    data.extend(np.ascontiguousarray(x,dtype='<f4').tobytes())
def packed(w):
    scale=np.maximum(np.abs(w).max(axis=1),1e-12)/127
    put(scale)
    data.extend(np.rint(w/scale[:,None]).clip(-127,127).astype('int8').tobytes())
def norm(prefix):
    put(arrays[prefix+'.weight'])
    put(arrays[prefix+'.bias'])
packed(arrays['embeddings.word_embeddings.weight'])
put(arrays['embeddings.position_embeddings.weight'][:256]+arrays['embeddings.token_type_embeddings.weight'][0])
norm('embeddings.LayerNorm')
for i in range(6):
    for part in ['attention.self.query','attention.self.key','attention.self.value','attention.output.dense','intermediate.dense','output.dense']:
        prefix=f'encoder.layer.{i}.'+part
        name=f'/encoder/layer.{i}/'+part.replace('.','/')+'/MatMul'
        node=next(n for n in g.node if n.name==name)
        packed(arrays[node.input[1]].T)
        put(arrays[prefix+'.bias'])
        if part.endswith('output.dense'):
            norm(prefix[:-5]+'LayerNorm')
version=json.load(open('app/snapshot.json'))['meta']['version']
put(np.load(next(store.glob(version+'.*.npy'))))
vocab=json.load(open(store/'model/tokenizer.json'))['model']['vocab']
assert len(vocab)==30522
(root/'words.json').write_text(json.dumps(vocab,ensure_ascii=False,separators=(',',':')))
for i, start in enumerate(range(0,len(data),4000000)):
    (root/f'mini-{i}.bin').write_bytes(data[start:start+4000000])
print(len(data),hashlib.sha256(data).hexdigest())
