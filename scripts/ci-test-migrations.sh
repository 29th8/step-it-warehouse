#!/usr/bin/env bash
set -euo pipefail

: "${BASE_SHA:?Missing base commit for migration verification}"
: "${DATABASE_URL:?Missing isolated CI database URL}"
if [[ ! "$DATABASE_URL" =~ ^postgresql://ci:ci-only@localhost:5432/warehouse_ci\?schema=public$ ]]; then
  echo "Refusing to run migration test against a database other than the dedicated CI database." >&2
  exit 1
fi
if [[ "$BASE_SHA" =~ ^0+$ ]] || ! git cat-file -e "${BASE_SHA}^{commit}"; then
  echo "Cannot determine a valid base commit for the migration test." >&2
  exit 1
fi

base_schema=$(mktemp)
trap 'rm -f "$base_schema"' EXIT
git show "${BASE_SHA}:prisma/schema.prisma" > "$base_schema"

while IFS= read -r migration; do
  [[ -z "$migration" ]] && continue
  if ! git diff --quiet "$BASE_SHA" HEAD -- "prisma/migrations/$migration"; then
    echo "Existing migration changed or removed: $migration. Add a new migration instead." >&2
    exit 1
  fi
done < <(git ls-tree -d --name-only "${BASE_SHA}:prisma/migrations")

npx prisma db push --schema "$base_schema" --skip-generate
while IFS= read -r migration; do
  [[ -z "$migration" ]] && continue
  npx prisma migrate resolve --applied "$migration" --schema prisma/schema.prisma
done < <(git ls-tree -d --name-only "${BASE_SHA}:prisma/migrations")
npx prisma migrate deploy --schema prisma/schema.prisma
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
