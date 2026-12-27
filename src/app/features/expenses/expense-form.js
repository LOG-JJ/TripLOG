const DEFAULT_PAYMENT_METHOD = "card";
const PAYMENT_METHOD_LABELS = {
  card: "카드",
  cash: "현금",
  transfer: "계좌",
};

function getPaymentMethodLabel(value) {
  return PAYMENT_METHOD_LABELS[value] || "";
}

function getDefaultExpenseCategory() {
  return "식비";
}

window.TripLog.register("features.expenses.form", {
  DEFAULT_PAYMENT_METHOD,
  getPaymentMethodLabel,
  getDefaultExpenseCategory,
});
