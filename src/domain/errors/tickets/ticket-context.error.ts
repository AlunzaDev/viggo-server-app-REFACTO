export type TicketContextError = {
  ok: false;
  codRepuesta: "01";
  codigoError: string;
  descripcionError: string;
};

export class TicketContextErrorFactory {
  static invalidTicket(): TicketContextError {
    return this.create("02", "BOLETO NO VALIDO");
  }

  static storeNotEnabled(): TicketContextError {
    return this.create("04", "COBRO NO HABILITADO PARA ESTA TIENDA");
  }

  static blacklisted(): TicketContextError {
    return this.create(
      "02",
      "El boleto se encuentra en lista negra, contacte con el proveedor",
    );
  }

  static create(
    codigoError: string,
    descripcionError: string,
  ): TicketContextError {
    return {
      ok: false,
      codRepuesta: "01",
      codigoError,
      descripcionError,
    };
  }
}
