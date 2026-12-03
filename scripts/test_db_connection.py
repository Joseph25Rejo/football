from api.database import (
    get_database_path,
    get_connection,
    list_tables,
    get_database_stats,
)
from api.database import check_required_tables

missing = check_required_tables()

if missing:
    print("Missing required tables:", missing)
else:
    print("Database validation successful!")

print("Database:", get_database_path())

print("\nTables:")
for table in list_tables():
    print("-", table)

print("\nDatabase statistics:")
print(get_database_stats())