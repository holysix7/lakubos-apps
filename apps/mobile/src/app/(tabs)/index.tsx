import { OpenShiftForm } from "../../components/organisms/open-shift-form";
import { ProductCatalog } from "../../components/organisms/product-catalog";
import { currentShift } from "../../data/shifts";
import { useLocalQuery } from "../../hooks/use-local-query";

export default function Sell() {
  const { data: shift } = useLocalQuery(["shift"], (ctx) => currentShift(ctx));
  if (shift === undefined) return null;
  return shift ? <ProductCatalog /> : <OpenShiftForm />;
}
