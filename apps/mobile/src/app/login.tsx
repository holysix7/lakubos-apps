import { ROLE_LABEL } from "@lakubos/core";
import { useState } from "react";
import { View } from "react-native";
import { Button } from "../components/atoms/button";
import { Card } from "../components/atoms/card";
import { ListRow } from "../components/molecules/list-row";
import { PinPad } from "../components/molecules/pin-pad";
import { WelcomeTemplate } from "../components/templates/screen-template";
import { listUsers, type User, verifyPin } from "../data/users";
import { useAppMutation } from "../hooks/use-app-mutation";
import { useLocalQuery } from "../hooks/use-local-query";
import { useApp } from "../providers/app-provider";

export default function Login() {
  const { ctx, storeName, setUser } = useApp();
  const { data: users = [] } = useLocalQuery(["users"], listUsers);
  const [chosen, setChosen] = useState<User | null>(null);
  const [pin, setPin] = useState("");

  const login = useAppMutation(async (args: { userId: string; pin: string }) => {
    try {
      setUser(await verifyPin(ctx, args.userId, args.pin));
    } finally {
      setPin("");
    }
  });
  const type = (next: string) => {
    setPin(next);
    if (next.length === 6 && chosen) login.run({ userId: chosen.id, pin: next });
  };

  return (
    <WelcomeTemplate
      title={storeName ?? ""}
      subtitle={chosen ? `Masukkan PIN ${chosen.name}` : "Siapa yang jaga?"}
    >
      {chosen ? (
        <View className="gap-6 pt-4">
          <PinPad pin={pin} onChange={type} disabled={login.busy} />
          <Button
            title="Ganti orang"
            kind="quiet"
            onPress={() => {
              setChosen(null);
              setPin("");
            }}
          />
        </View>
      ) : (
        <Card>
          {users.map((user) => (
            <ListRow
              key={user.id}
              title={user.name}
              note={ROLE_LABEL[user.role]}
              onPress={() => setChosen(user)}
            />
          ))}
        </Card>
      )}
    </WelcomeTemplate>
  );
}
