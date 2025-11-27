const logger = {
  info: (...args: readonly unknown[]) => console.error("[INFO]", ...args),
  error: (...args: readonly unknown[]) => console.error("[ERROR]", ...args),
  success: (...args: readonly unknown[]) => console.error("[SUCCESS]", ...args),
};

export default logger;