import type { Request, Response } from "express";
import type { DashboardQueryDto } from "../../../domain/dtos/dashboard/dashboard-query.dto";
import { ErrorService } from "../../helpers/error.service";
import type { DashboardService } from "../../../application/services/dashboard/dashboard.service";
import type { StatisticsService } from "../../../application/services/statistics/statistics.service";
import { projectAccessFromRequest } from "../../middlewares";

export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly statistics: StatisticsService,
  ) {}

  getMetrics = async (req: Request, res: Response) => {
    try {
      const dto = req.query as unknown as DashboardQueryDto;
      const projects = await this.statistics.projectsInScope(projectAccessFromRequest(req), dto.projectId ? [dto.projectId] : null);
      return res.json(await this.dashboard.getMetrics(projects.map((project) => project.id), dto.from, dto.to));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
