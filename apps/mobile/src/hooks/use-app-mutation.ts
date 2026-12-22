import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { showError } from "../lib/show-error";
import { useApp } from "../providers/app-provider";

interface Options<Result> {
  onSuccess?: (result: Result) => void;
  /** Langsung kirim perubahan ke server kalau HP sudah terhubung. */
  sync?: boolean;
}

/** Aksi tombol: cegah klik dobel, tampilkan error, dan segarkan semua data di layar. */
export function useAppMutation<Args = void, Result = void>(
  work: (args: Args) => Promise<Result>,
  { onSuccess, sync = false }: Options<Result> = {},
) {
  const { syncSoon } = useApp();
  const queryClient = useQueryClient();
  // isPending baru berubah di render berikutnya, jadi klik cepat perlu dikunci di sini.
  const locked = useRef(false);
  const mutation = useMutation({
    mutationFn: work,
    onSuccess: (result) => {
      void queryClient.invalidateQueries();
      if (sync) syncSoon();
      onSuccess?.(result);
    },
    onError: showError,
    onSettled: () => {
      locked.current = false;
    },
  });
  return {
    busy: mutation.isPending,
    run: (args: Args) => {
      if (locked.current) return;
      locked.current = true;
      mutation.mutate(args);
    },
  };
}
