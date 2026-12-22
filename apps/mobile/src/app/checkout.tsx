import { EmptyState } from "../components/molecules/empty-state";
import { CheckoutForm } from "../components/organisms/checkout-form";
import { ScreenTemplate } from "../components/templates/screen-template";
import { useApp } from "../providers/app-provider";

export default function Checkout() {
  const { cart } = useApp();
  if (cart.length > 0) return <CheckoutForm />;
  return (
    <ScreenTemplate>
      <EmptyState>Keranjang kosong.</EmptyState>
    </ScreenTemplate>
  );
}
