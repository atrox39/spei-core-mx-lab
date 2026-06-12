migrate:
	@if docker ps -a --format '{{.Names}}' | grep -qx db2_banco; then \
		if ! docker ps --format '{{.Names}}' | grep -qx db2_banco; then \
			docker start db2_banco; \
		fi; \
	else \
		docker compose up -d; \
	fi
	docker cp schema.sql db2_banco:/tmp/schema.sql
	docker exec -it db2_banco bash -c "su - db2inst1 -c 'db2 connect to BLUDB && db2 -tvf /tmp/schema.sql'"
