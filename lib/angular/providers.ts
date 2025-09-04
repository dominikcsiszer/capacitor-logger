import { EnvironmentProviders, makeEnvironmentProviders } from "@angular/core";
import { Logger } from "../logger";
import { LoggerInit, Transport } from "../types";

export function provideLogger(
  init?: LoggerInit,
  transports: Transport[] = []
): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: Logger, useFactory: () => new Logger({ ...init, transports }) },
  ]);
}
