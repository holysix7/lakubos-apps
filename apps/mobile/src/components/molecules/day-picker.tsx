import { View } from "react-native";
import { addDays, dateText } from "../../lib/dates";
import { IconButton } from "../atoms/icon-button";
import { Text } from "../atoms/text";

export function DayPicker({ day, onChange }: { day: Date; onChange: (day: Date) => void }) {
  const today = dateText(day) === dateText(new Date());
  return (
    <View className="flex-row items-center gap-2">
      <IconButton icon="chevron-left" label="Hari sebelumnya" onPress={() => onChange(addDays(day, -1))} />
      <Text bold className="flex-1 text-center">
        {today ? "Hari ini" : dateText(day)}
      </Text>
      <IconButton
        icon="chevron-right"
        label="Hari berikutnya"
        disabled={today}
        onPress={() => onChange(addDays(day, 1))}
      />
    </View>
  );
}
