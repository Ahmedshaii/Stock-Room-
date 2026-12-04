import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import stocksRouter from "./stocks.js";
import solveRouter from "./solve.js";
import demoRouter from "./demo.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(stocksRouter);
router.use(solveRouter);
router.use(demoRouter);

export default router;
