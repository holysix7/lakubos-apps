import { Panel } from "../atoms/panel";

export function NewPinNotice({ name, pin }: { name: string; pin: string }) {
  return (
    <Panel>
      <div role="status" className="grid gap-2 p-6">
        <p>PIN sementara untuk {name}</p>
        <p data-testid="new-pin" className="font-bold font-mono text-4xl tracking-widest">
          {pin}
        </p>
        <p className="text-muted">
          Catat sekarang, karena cuma tampil sekali. {name} akan diminta menggantinya saat masuk di HP.
        </p>
      </div>
    </Panel>
  );
}
