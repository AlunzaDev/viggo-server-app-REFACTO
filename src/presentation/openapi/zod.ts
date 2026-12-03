import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "../../domain/dtos/shared/zod";

extendZodWithOpenApi(z);

export { z };
