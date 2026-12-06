import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import stocksRouter from "./stocks.js";
import solveRouter from "./solve.js";
import demoRouter from "./demo.js";
import authRouter from "./auth.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(stocksRouter);
router.use(solveRouter);
router.use(demoRouter);
router.use(authRouter);

export default router;
