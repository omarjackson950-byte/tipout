import deployedFile from "../../../deployments/testnet.json";

export type Deployed = {
  network: string;
  passphrase: string;
  rpcUrl: string;
  horizonUrl: string;
  friendbotUrl: string;
  faucetUrl: string;
  usdc: {
    code: string;
    issuer: string;
    contractId: string;
    decimals: number;
  };
  contractId: string;
  faucetId: string;
  faucetEach: string;
  admin: string;
  deployTx: string;
  wasmHash: string;
  exampleShiftId: number;
  exampleAccounts: string[];
  transactions: Record<string, string>;
};

export const deployed = deployedFile as Deployed;

export const contractReady = deployed.contractId.startsWith("C");

export function expertTx(hash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export function expertContract(id: string): string {
  return `https://stellar.expert/explorer/testnet/contract/${id}`;
}

export function expertAccount(id: string): string {
  return `https://stellar.expert/explorer/testnet/account/${id}`;
}

export function tipUrl(shiftId: number): string {
  const path = window.location.pathname.endsWith("/")
    ? window.location.pathname
    : `${window.location.pathname}`;
  return `${window.location.origin}${path}#/shift/${shiftId}/tip`;
}

export function shorten(value: string): string {
  if (value.length <= 12) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
