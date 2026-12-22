import { ROLE_LABEL } from "@lakubos/core";
import { Alert } from "react-native";
import { Card } from "../components/atoms/card";
import { IconButton } from "../components/atoms/icon-button";
import { ListRow } from "../components/molecules/list-row";
import { UserForm } from "../components/organisms/user-form";
import { ScreenTemplate } from "../components/templates/screen-template";
import { listUsers, removeUser, type User } from "../data/users";
import { useAppMutation } from "../hooks/use-app-mutation";
import { useLocalQuery } from "../hooks/use-local-query";
import { useApp } from "../providers/app-provider";

export default function Users() {
  const { ctx, user: me } = useApp();
  const { data: users = [] } = useLocalQuery(["users"], listUsers);
  const remove = useAppMutation((id: string) => removeUser(ctx, me!, id));
  const confirmRemove = (user: User) =>
    Alert.alert(`Hapus ${user.name}?`, "Transaksi lamanya tetap tersimpan.", [
      { text: "Tidak jadi", style: "cancel" },
      { text: "Hapus", style: "destructive", onPress: () => remove.run(user.id) },
    ]);

  return (
    <ScreenTemplate>
      <Card>
        {users.map((user) => (
          <ListRow
            key={user.id}
            title={user.name}
            note={ROLE_LABEL[user.role]}
            right={
              user.id === me?.id ? (
                "Kamu"
              ) : (
                <IconButton icon="trash" label={`Hapus ${user.name}`} onPress={() => confirmRemove(user)} />
              )
            }
          />
        ))}
      </Card>
      <UserForm />
    </ScreenTemplate>
  );
}
