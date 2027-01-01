"""Expand common service-specific nouns and verbs, then match operation names."""

import re

NOUNS = {
    "s3": {"file": "object", "blob": "object", "folder": "prefix"},
    "ec2": {"machine": "instance", "vm": "instance", "server": "instance"},
    "dynamodb": {"row": "item", "record": "item"},
    "sqs": {"notification": "message"},
    "sns": {"notification": "message"},
}
VERBS = {
    "fetch": "get",
    "retrieve": "get",
    "show": "list",
    "enumerate": "list",
    "add": "create",
    "destroy": "delete",
    "erase": "delete",
    "turnoff": "stop",
    "shutdown": "stop",
    "turnon": "start",
    "execute": "invoke",
    "trigger": "invoke",
    "upload": "put",
    "download": "get",
    "read": "get",
    "write": "put",
    "remove": "delete",
}
ACTIONS = set(
    "list get send create delete update put start stop invoke publish receive describe run restart".split()
)


def infer(q, services):
    raw = re.findall(
        r"[a-z0-9-]+",
        q.lower()
        .replace("shut down", "shutdown")
        .replace("turn off", "turnoff")
        .replace("turn on", "turnon"),
    )
    names = set(raw) & services
    if len(names) != 1:
        return set()
    service = names.pop()
    tokens = [VERBS.get(t, t) for t in raw if t != service]
    verbs = [t for t in tokens if t in ACTIONS]
    if len(verbs) != 1:
        return set()
    verb = verbs[0]
    nounmap = NOUNS.get(service, {})
    nouns = {
        nounmap.get(w, w)
        for t in tokens
        if t not in ACTIONS
        for w in [t.removesuffix("s")]
    }
    # A file format can stand in for an S3 object in a transfer request.
    # Avoid guessing when a bucket or its configuration is the target.
    if (
        service == "s3"
        and verb in {"get", "put"}
        and nouns & {"csv", "json", "pdf", "parquet", "image", "zip", "txt", "xml"}
        and not nouns & {"bucket", "policy", "acl", "tag", "tagging", "version"}
    ):
        nouns.add("object")
    if service == "sns" and verb in {"send", "publish"} and "message" in nouns:
        return {(service, "publish")}
    if service == "lambda" and verb in {"invoke", "run"}:
        return {(service, "invoke")}
    if service == "sqs" and verb in {"get", "read"}:
        verb = "receive"
    if service == "ec2" and verb in {"list", "get"}:
        verb = "describe"
    if service == "ec2" and verb == "restart":
        verb = "reboot"
    return {
        (service, verb + n + suffix)
        for n in nouns
        if len(n) > 2
        for suffix in ["", "s"]
    }
