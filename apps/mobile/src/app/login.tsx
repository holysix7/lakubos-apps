import { ROLE_LABEL } from "@lakubos/core";
import { useState } from "react";
import { View } from "react-native";
import { Button } from "../components/atoms/button";
import { Card } from "../components/atoms/card";
import { ListRow } from "../components/molecules/list-row";
import { PinPad } from "../components/molecules/pin-pad";
import { LeaveStoreButton } from "../components/organisms/leave-store-button";
import { WelcomeTemplate } from "../components/templates/screen-template";
import { listUsers, type User } from "../data/users";
import { useAppMutation } from "../hooks/use-app-mutation";
import { useLocalQuery } from "../hooks/use-local-query";
import { useApp } from "../providers/app-provider";
import { signIn } from "../services/auth";

export default function Login() {
  const { ctx, storeName, finishSignIn, syncSoon } = useApp();
  const { data: users = [] } = useLocalQuery(["users"], listUsers);
  const [chosen, setChosen] = useState<User | null>(null);
  const [pin, setPin] = useState("");

  const login = useAppMutation(async (args: { userId: string; pin: string }) => {
    try {
      finishSignIn(await signIn(ctx, args.userId, args.pin), args.pin);
    } catch (error) {
      // Mungkin PIN-nya baru direset owner dan HP belum tahu.
      syncSoon();
      throw error;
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
      footer={chosen ? undefined : <LeaveStoreButton />}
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
