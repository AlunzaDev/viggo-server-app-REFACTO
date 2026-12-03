import { ProjectEntity } from "../../../domain/entities/parking/project.entity";

export const toMobileParkingArea = (proyecto: ProjectEntity) => ({
  id: proyecto.id,
  uid: proyecto.id,
  nombre: proyecto.nombre,
  coordinates: proyecto.coordinates,
  ciudad: proyecto.ciudad,
  identificador: proyecto.identificador,
  descripcion: proyecto.descripcion ?? "",
  img: proyecto.img ?? "",
  estado: proyecto.estado,
});
