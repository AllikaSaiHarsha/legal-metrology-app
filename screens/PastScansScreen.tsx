import React from "react";
import RoundsApp from "./RoundsApp";

// Preserve the old navigation entry without a second connection or identity.
export default function PastScansScreen() {
  return <RoundsApp startAt="History" />;
}
