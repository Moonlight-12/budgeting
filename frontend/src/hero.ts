import { heroui } from "@heroui/theme";

export default heroui({
  addCommonColors: false,
  defaultTheme: "dark",
  themes: {
    dark: {
      colors: {
        background: {
          DEFAULT: "#0a0c10",
        },
        foreground: {
          DEFAULT: "#e8ecf4",
        },
        primary: {
          DEFAULT: "#5eead4",
          foreground: "#04211c",
        },
      },
    },
  },
});
