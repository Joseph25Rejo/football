
import duckdb
from tabulate import tabulate

con = duckdb.connect("data/sample/app.duckdb", read_only=True)

tables = con.execute("SHOW TABLES").fetchall()

print("\n" + "=" * 80)
print("DATABASE TABLES")
print("=" * 80)

for (table_name,) in tables:
    count = con.execute(f'SELECT COUNT(*) FROM "{table_name}"').fetchone()[0]

    print(f"\n{'-' * 80}")
    print(f"TABLE: {table_name} | ROWS: {count}")
    print("-" * 80)

    schema = con.execute(f'DESCRIBE "{table_name}"').fetchdf()

    print("\nCOLUMNS:")
    print(tabulate(schema, headers="keys", tablefmt="rounded_outline", showindex=False))

    print("\nSAMPLE ROWS:")
    sample = con.execute(f'SELECT * FROM "{table_name}" LIMIT 3').fetchdf()

    print(tabulate(sample, headers="keys", tablefmt="rounded_outline", showindex=False))

con.close()
