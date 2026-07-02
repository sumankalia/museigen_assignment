import fs from "fs/promises";

export const readFile = async (filePath) => {
  const data = await fs.readFile(filePath, "utf8");

  return JSON.parse(data);
};
