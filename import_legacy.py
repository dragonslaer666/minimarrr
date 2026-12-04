"""Copy a legacy SQLite CRM into an empty, separate SQLite file."""
import argparse
import sqlite3
from pathlib import Path
from sqlalchemy import create_engine, URL
from main import Base


def migrate(source, target, owner, name):
    if not source.is_file() or target.exists():
        raise SystemExit("Specify an existing source and a NEW destination")
    source=source.resolve()
    target=target.resolve()
    db=sqlite3.connect(source.as_uri()+"?mode=ro",uri=True)
    if "organization_id" in {r[1] for r in db.execute("pragma table_info(users)")}:
        raise SystemExit("Already migrated")
    row=db.execute("select id from users where lower(email)=lower(?)",(owner,)).fetchone()
    if not row:
        raise SystemExit("Owner email not found")
    db.close()
    engine=create_engine(URL.create("sqlite",database=str(target)))
    Base.metadata.create_all(engine)
    import secrets
    with sqlite3.connect(target) as out:
        out.execute("ATTACH DATABASE ? AS old",(source.as_uri()+"?mode=ro",))
        out.execute("BEGIN")
        out.execute("INSERT INTO organizations(id,name,owner,hook,ai_limit) VALUES(1,?,?,?,500)",(name,row[0],secrets.token_urlsafe(24)))
        for table in ("users","clients","orders","messages","members","companies","sales","tasks","activity","conversation_reviews","rules"):
            before={r[1] for r in out.execute(f"pragma old.table_info({table})")}
            if not before:
                continue
            cols=",".join('"'+r[1]+'"' for r in out.execute(f"pragma main.table_info({table})") if r[1] in before)
            out.execute(f'INSERT INTO main."{table}" ({cols},organization_id) SELECT {cols},1 FROM old."{table}"')
        out.execute("UPDATE rules SET notify=0")
        out.execute("UPDATE members SET role='pending' WHERE id<>?",row)
        out.commit()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("source",type=Path)
    parser.add_argument("target",type=Path)
    parser.add_argument("--owner",required=True)
    parser.add_argument("--name",required=True)
    args=parser.parse_args()
    migrate(**vars(args))
