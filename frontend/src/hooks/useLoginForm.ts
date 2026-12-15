import { useState } from "react";
import type { UserInput } from "./types";

export function useLoginForm(submit: (input: UserInput) => Promise<unknown>) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    submit: async () => {
      await submit({ name, email, password, role: "admin" });
    },
  };
}
