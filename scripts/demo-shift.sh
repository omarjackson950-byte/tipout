#!/usr/bin/env bash
# Replay a TipOut shift with identities you have already created in the Stellar CLI.
# This script does not contain secret keys.
#
#   stellar keys generate my-house --network testnet --fund
#   stellar keys generate my-server --network testnet --fund
#   stellar keys generate my-busser --network testnet --fund
#   stellar keys generate my-bartender --network testnet --fund
#   stellar keys generate my-tipper --network testnet --fund
#
# Each account needs a testnet USDC trustline and the house and tipper need a USDC balance.
# See the README. Then:
#
#   HOUSE=my-house TIPPER=my-tipper SERVER=my-server BUSSER=my-busser BARTENDER=my-bartender \
#     bash scripts/demo-shift.sh
set -euo pipefail

CONTRACT="${CONTRACT:-CDB5FYKRGRTW27A2LHPVH7GNJRTGP3V5WSNUJAXEJEDNU4MXITCI7YZB}"
NETWORK="${NETWORK:-testnet}"
HOUSE="${HOUSE:?set HOUSE to a stellar keys identity}"
TIPPER="${TIPPER:?set TIPPER to a stellar keys identity}"
SERVER="${SERVER:?set SERVER to a stellar keys identity}"
BUSSER="${BUSSER:?set BUSSER to a stellar keys identity}"
BARTENDER="${BARTENDER:?set BARTENDER to a stellar keys identity}"
POOL_HOUSE="${POOL_HOUSE:-80000000}"
POOL_TIP="${POOL_TIP:-20000000}"

house_addr="$(stellar keys address "$HOUSE")"
tipper_addr="$(stellar keys address "$TIPPER")"
server_addr="$(stellar keys address "$SERVER")"
busser_addr="$(stellar keys address "$BUSSER")"
bartender_addr="$(stellar keys address "$BARTENDER")"

members="[{\"account\":\"$server_addr\",\"name\":\"Server\",\"role\":\"Server\",\"weight\":10,\"hours\":500},{\"account\":\"$busser_addr\",\"name\":\"Busser\",\"role\":\"Busser\",\"weight\":10,\"hours\":500},{\"account\":\"$bartender_addr\",\"name\":\"Bartender\",\"role\":\"Bartender\",\"weight\":10,\"hours\":500}]"

shift_id="$(stellar contract invoke \
  --contract-id "$CONTRACT" \
  --source-account "$HOUSE" \
  --network "$NETWORK" \
  --send yes \
  -- create_shift \
  --caller "$house_addr" \
  --label "Demo shift" \
  --members "$members")"

echo "Created shift $shift_id"

stellar contract invoke \
  --contract-id "$CONTRACT" \
  --source-account "$HOUSE" \
  --network "$NETWORK" \
  --send yes \
  -- deposit \
  --from "$house_addr" \
  --shift_id "$shift_id" \
  --amount "$POOL_HOUSE"

stellar contract invoke \
  --contract-id "$CONTRACT" \
  --source-account "$TIPPER" \
  --network "$NETWORK" \
  --send yes \
  -- deposit \
  --from "$tipper_addr" \
  --shift_id "$shift_id" \
  --amount "$POOL_TIP"

stellar contract invoke \
  --contract-id "$CONTRACT" \
  --source-account "$HOUSE" \
  --network "$NETWORK" \
  --send yes \
  -- settle \
  --caller "$house_addr" \
  --shift_id "$shift_id"

echo "Paid shift $shift_id"
