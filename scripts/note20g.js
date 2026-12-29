// USITC Chapter 99, U.S. note 20(g), seating exceptions 3–8.
export const china301Note20gSeatingOverrides = [
  { prefix: "94016140", code: "9903.88.04", exclude: ["9401614001"], sentinel: "9401614011" },
  { prefix: "94016960", code: "9903.88.04", exclude: ["9401696001"], sentinel: "9401696011" },
  { prefix: "94017100", code: "9903.88.04", exclude: ["9401710001", "9401710005", "9401710006", "9401710007"], sentinel: "9401710011" },
  { prefix: "94017900", code: "9903.88.04", exclude: ["9401790001", "9401790002", "9401790003", "9401790004"], sentinel: "9401790011" },
  { prefix: "94018020", code: "9903.88.04", exclude: ["9401802001"], sentinel: "9401802011" },
  { prefix: "94018040", code: "9903.88.04", exclude: ["9401804001"], sentinel: "9401804006" }
];
