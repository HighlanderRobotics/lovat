module.exports = {
  preset: "jest-expo",
  testMatch: [
    "<rootDir>/test/jest/**/*.test.ts",
    "<rootDir>/test/jest/**/*.test.tsx",
  ],
  setupFilesAfterEnv: ["<rootDir>/test/jest/setup.ts"],
  moduleNameMapper: {
    "^@babel/runtime/(.*)$": "<rootDir>/node_modules/@babel/runtime/$1",
    "^@lovat/forms$": "<rootDir>/../../packages/forms/dist/index.js",
    "^@lovat/games/2026$": "<rootDir>/../../packages/games/dist/2026/index.js",
    "^@lovat/contracts/report-transfer$":
      "<rootDir>/../../packages/contracts/dist/report-transfer.js",
    "^lucide-react-native$":
      "<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js",
    "^@highlanderrobotics/magnolia-tokens/v2$":
      "<rootDir>/node_modules/@highlanderrobotics/magnolia-tokens/dist/v2.js",
  },
  clearMocks: true,
  restoreMocks: true,
  coverageDirectory: "test-report/coverage",
  coverageReporters: ["text", "html", "lcov", "json-summary"],
  collectCoverageFrom: [
    "lib/collection/reportStateStore.ts",
    "lib/collection/qrPayload.ts",
    "lib/storage/scoutReportMigrations.ts",
    "lib/storage/historyStore.ts",
    "lib/lovatAPI/collectionRequests.ts",
    "lib/collection/ui/GameTimer.tsx",
    "lib/components/Button.tsx",
    "app/game/submit.tsx",
  ],
  coverageThreshold: {
    global: { lines: 85, statements: 85, branches: 70, functions: 90 },
  },
  reporters: [
    "default",
    ["jest-junit", { outputDirectory: "test-report", outputName: "junit.xml" }],
  ],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|expo-router|@react-navigation/.*|react-native-svg|react-native-safe-area-context|uuid|jotai|zustand|@lovat/.*|@highlanderrobotics/magnolia-[^/]+))",
  ],
};
