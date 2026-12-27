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
