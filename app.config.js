export default ({ config }) => {
  return {
    ...config,
    name: "Futbol App",
    slug: "myappf",
    version: "1.0.0",
    orientation: "portrait",
    platforms: ["ios", "android", "web"],
    icon: "./assets/icon.png",
    web: {
      ...config.web,
      bundler: "metro",
      output: "single",
      favicon: "./assets/favicon.png",
    },
    ios: {
      ...config.ios,
      bundleIdentifier: "com.agustinwaller.myappf",
      buildNumber: "1.0.0",
      supportsTablet: true,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSPhotoLibraryUsageDescription: "Se necesita acceso a tu galeria para elegir foto de perfil.",
        NSPhotoLibraryAddUsageDescription: "Se necesita acceso para guardar tu foto de perfil.",
        NSCameraUsageDescription: "Se necesita acceso a la camara para tomar una foto de perfil.",
      },
    },
    android: {
      ...config.android,
      package: "com.agustinwaller.myappf",
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#0D2373",
      },
    },
    assetBundlePatterns: ["**/*"],
    plugins: ["expo-font", "expo-asset", "expo-image-picker", "expo-document-picker", "expo-sharing", "expo-notifications", "expo-status-bar"],
    extra: {
      ...config.extra,
      eas: {
        projectId: "e1a47852-17e1-4bc0-8113-8dbe71971d38",
      },
      firebase: {
        apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "",
        authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
        projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "",
        storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
        messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
        appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "",
      },
    },
  };
};
