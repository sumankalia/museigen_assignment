import express from "express";
import entitiesRoutes from "./routes/entities.js";

const PORT = 3000;

const app = express();

app.use("/entities", entitiesRoutes);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}...`);
});
