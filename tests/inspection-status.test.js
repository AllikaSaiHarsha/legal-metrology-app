import React from "react";
import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { queueLabel, declarationLabel } from "../services/rounds-labels";

test("local storage and server receipt have separate labels", () => {
 render(React.createElement(React.Fragment, null, React.createElement(Text, null, queueLabel("saved")), React.createElement(Text, null, queueLabel("received"))));
 expect(screen.getByText("Saved on device")).toBeTruthy();
 expect(screen.getByText("Server received")).toBeTruthy();
});

test("unresolved evidence remains a review state", () => {
 expect(declarationLabel("needs_review")).toBe("Needs review");
 expect(declarationLabel("not_applicable")).toBe("N/A");
});
