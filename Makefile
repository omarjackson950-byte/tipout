.PHONY: test contract web

test: contract web

contract:
	cd contracts/tipout && cargo test

web:
	cd web && npm test
