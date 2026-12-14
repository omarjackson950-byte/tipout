export const ROLE_PRESETS = [
  { role: "Server", weight: 10 },
  { role: "Bartender", weight: 10 },
  { role: "Busser", weight: 6 },
  { role: "Barback", weight: 6 },
  { role: "Host", weight: 5 },
  { role: "Cook", weight: 8 },
] as const;

export type DraftPerson = {
  key: string;
  name: string;
  role: string;
  weight: string;
  hours: string;
  account: string;
};

export function blankPerson(role = "Server", weight = "10"): DraftPerson {
  return {
    key: crypto.randomUUID(),
    name: "",
    role,
    weight,
    hours: "",
    account: "",
  };
}

export function examplePeople(): DraftPerson[] {
  return [
    { key: crypto.randomUUID(), name: "Server", role: "Server", weight: "10", hours: "5.00", account: "" },
    { key: crypto.randomUUID(), name: "Busser", role: "Busser", weight: "10", hours: "5.00", account: "" },
    { key: crypto.randomUUID(), name: "Bartender", role: "Bartender", weight: "10", hours: "5.00", account: "" },
  ];
}
