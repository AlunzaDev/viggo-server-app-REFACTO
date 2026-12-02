export abstract class StripePaymentRepository {
  abstract findUserById(usuarioId: string): Promise<{ id: string; nombre: string; apellido: string; correo: string } | null>;
}
