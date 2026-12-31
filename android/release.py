#!/usr/bin/env python3
"""Hands a released version to the phones: writes the SQL that puts an APK into Koban's own database (db/003_android.sql).

    python3 android/release.py Koban-1.6.apk 7 1.6 "What is new" > release.json

The output is a JSON list of statements, to run one after the other. Phones see the version after the last one, and only if
every byte arrived. After a failure, run them all again: the first one starts over. Older versions are cleared at the end.
"""
import base64, hashlib, json, re, sys, zipfile

STEP = 90000  # characters of base64 in one statement


def statements(apk, code, name, notes):
    if not re.fullmatch(r"\d+(\.\d+){1,2}", name) or code < 1:
        raise SystemExit("not a version")
    text, sha = base64.b64encode(apk).decode(), hashlib.sha256(apk).hexdigest()
    quote = "'" + notes.replace("'", "''") + "'"
    out = [f"delete from public.rm_android where code = {code} and not ready; "
           f"insert into public.rm_android (code, name, notes, size, sha256) values ({code}, '{name}', {quote}, {len(apk)}, '{sha}');"]
    out += [f"update public.rm_android set apk = apk || '{text[i:i + STEP]}' where code = {code} and not ready;" for i in range(0, len(text), STEP)]
    out.append(f"update public.rm_android set ready = true where code = {code}; delete from public.rm_android where code < {code};")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 5:
        raise SystemExit(__doc__)
    path, code, name, notes = sys.argv[1:]
    if "AndroidManifest.xml" not in zipfile.ZipFile(path).namelist():
        raise SystemExit("not an APK")
    with open(path, "rb") as f:
        json.dump(statements(f.read(), int(code), name, notes), sys.stdout)
