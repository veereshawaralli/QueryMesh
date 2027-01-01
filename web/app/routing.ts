import services from "../../mesh/data/services.json" with { type: "json" };
const serviceNames = new Set(services);

export const labels = {
  auto: "Auto",
  all: "All",
  guides: "Coding guides",
  aws: "AWS reference",
  docs: "Tech docs",
} as const;
type Scope = keyof typeof labels;
export const scopes = Object.keys(labels) as Scope[];

export function savedScope(params: URLSearchParams): Scope {
  const name = params.get("scope");
  // Older shared searches with no scope were browser-only.
  return (
    scopes.find((s) => s === name) ?? (params.has("q") ? "guides" : "auto")
  );
}

// Choose a single index or the preferred index for All. Avoid broad service names such as "account",
// "connect" and "backup" that also appear in everyday coding questions.
export function collection(scope: string, query: string) {
  if (scope === "aws" || scope === "docs" || scope === "guides") return scope;
  const q = query.normalize("NFKC").trim();
  // Recognize service + operation searches across the complete SDK catalog.
  const pair = q.match(/^([\w-]+)[. :/]+([A-Z][a-z]+[A-Z]\w*)\b/);
  if (pair && serviceNames.has(pair[1].toLowerCase())) return "aws";
  if (
    /\b(aws|boto3?|s3|ec2|dynamodb|cloudwatch|cloudfront|cloudformation|route53|eks|ecs|ecr|sqs|sns|rds|iam|kms|ses|apigateway|sagemaker|firehose|kinesis|elasticache|fargate|eventbridge|cloudtrail|athena|redshift|bedrock|cognito|aurora db|secrets manager|step functions|api gateway)\b/i.test(
      q,
    ) ||
    /\b(getobject|putobject|listbuckets|listobjects(v2)?|describeinstances|runinstances|putitem|getqueueurl|invokefunction|getcalleridentity)\b/i.test(
      q,
    ) ||
    (/\blambda\b/i.test(q) &&
      /\b(invoke|deploy|trigger|serverless|createfunction|listfunctions)\b/i.test(
        q,
      ))
  )
    return "aws";
  if (
    /\b(react(?:js)?|jsx|use(state|effect|ref|context|reducer|callback|memo|layoutEffect|transition|id|deferredValue|syncExternalStore)|java|jdk|jvm|docker(?:file)?|kubectl|kubernetes|k8s)\b/i.test(
      q,
    )
  )
    return "docs";
  if (
    /\b(python|stdlib|asyncio|pathlib)\b/i.test(q) &&
    (/\b(docs?|documentation|reference|stdlib|api)\b/i.test(q) ||
      /\b(pathlib\.path(?!\.rglob)|asyncio\.create_task|subprocess|argparse|logging|threading|multiprocessing|unittest|http\.server|os\.path)\b/i.test(
        q,
      ) ||
      /^(python\s+)?(asyncio|pathlib)$/i.test(q))
  )
    return "docs";
  return "guides";
}

export function missingTopic(query: string) {
  if (
    /\bgraphql\b/i.test(query) &&
    !/\b(paginat\w*|cursors?|pageinfo|endcursor|hasnextpage)\b/i.test(query)
  )
    return "other GraphQL topics beyond cursor pagination";
  return "";
}
