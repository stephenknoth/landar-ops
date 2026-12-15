import { useState } from "react";
import { useAdmin } from "./useAdmin";
import type { Role, User } from "./types";

export function useUserEditor(user: User | undefined, onClose: () => void) {
  const { save } = useAdmin();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<Role>(user?.role ?? "member");
  const [active, setActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState("");
  const submit = async () => {
    await save.mutateAsync({
      id: user?.id,
      input: user
        ? { name, email, role, active, ...(password ? { password } : {}) }
        : { name, email, role, password },
    });
    onClose();
  };
  return {
    name,
    setName,
    email,
    setEmail,
    role,
    setRole,
    active,
    setActive,
    password,
    setPassword,
    save,
    submit,
  };
}
