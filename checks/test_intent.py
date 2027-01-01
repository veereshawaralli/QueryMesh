from mesh.index import Shard, top
from mesh.intent import infer


def test_intents():
    parts = [Shard(i) for i in range(3)]
    cases = [
        "How can I start a virtual machine in EC2",
        "How do I fetch a row in dynamodb",
        "List all my S3 buckets",
        "send a notification via sns",
        "How can I shut down ec2 instances",
        "upload a new file to s3",
        "list all functions in lambda",
        "how do I fetch messages from an sqs queue",
    ]
    expected = [
        "StartInstances",
        "GetItem",
        "ListBuckets",
        "Publish",
        "StopInstances",
        "PutObject",
        "ListFunctions",
        "ReceiveMessage",
    ]
    for question, api in zip(cases, expected):
        best = top([r for s in parts for r in s.query(question, 3, True)], 1)[0]
        assert best["api"] == api, (question, best["id"])
    assert not infer("delete and create s3 bucket", {"s3"})
    assert not infer("create bucket in s3 or dynamodb", {"s3", "dynamodb"})


def test_s3_transfers_by_format_require_clear_intent():
    assert ("s3", "getobject") in infer("read CSV from S3 in Python", {"s3"})
    assert ("s3", "putobject") in infer("upload images to S3", {"s3"})
    for query in ("S3 CSV", "get S3 bucket policy as json", "read and write S3 CSV"):
        assert ("s3", "getobject") not in infer(query, {"s3"})
    assert ("ec2", "getobject") not in infer("read ec2 image", {"ec2"})
