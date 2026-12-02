export abstract class StripePaymentDatasource {
  abstract findUserById(usuarioId: string): Promise<{ id: string; nombre: string; apellido: string; correo: string } | null>;
}
