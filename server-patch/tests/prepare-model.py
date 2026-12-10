"""Fetch the four pinned MiniLM files into an isolated verification cache."""
import argparse
from hashlib import sha256
from pathlib import Path
import tempfile
from urllib.request import urlopen

MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2"
REVISION = "2c4055b12046f11709e9df2c122e59ffbdc2f900"
FILES = {
    "config.json": "05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7",
    "tokenizer_config.json": "3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2",
    "tokenizer.json": "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441",
    "onnx/model_quantized.onnx": "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
}


def verify(file, expected):
    digest = sha256()
    with file.open("rb") as stream:
        while chunk := stream.read(1024 * 1024):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError(f"Incorrect pinned model bytes in {file}")


def prepare(cache):
    for name, digest in FILES.items():
        dest = cache / MODEL / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.exists():
            verify(dest, digest)
            continue
        with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
            fetched = Path(temp) / "download"
            with urlopen(f"https://huggingface.co/{MODEL}/resolve/{REVISION}/{name}", timeout=180) as src, fetched.open("wb") as out:
                while chunk := src.read(1024 * 1024):
                    out.write(chunk)
            verify(fetched, digest)
            fetched.replace(dest)
        print(f"Verified {name}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    prepare(parser.parse_args().cache)
