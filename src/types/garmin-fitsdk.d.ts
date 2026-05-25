declare module '@garmin/fitsdk' {
  export class Encoder {
    constructor(options?: { fieldDescriptions?: Record<string, unknown> | null });
    close(): Uint8Array;
    writeMesg(mesg: Record<string, unknown> & { mesgNum: number }): this;
    onMesg(mesgNum: number, mesg: Record<string, unknown>): this;
    addDeveloperField(
      key: string,
      developerDataIdMesg: Record<string, unknown>,
      fieldDescriptionMesg: Record<string, unknown>
    ): this;
  }

  export class Decoder {
    constructor(stream: Stream);
    isFIT(): boolean;
    checkIntegrity(): boolean;
    read(options?: Record<string, unknown>): {
      messages: Record<string, Array<Record<string, unknown>>>;
      errors: unknown[];
    };
  }

  export class Stream {
    static fromByteArray(data: number[]): Stream;
    static fromBuffer(buffer: Buffer): Stream;
    static fromArrayBuffer(arrayBuffer: ArrayBuffer | ArrayBufferLike): Stream;
  }

  export class CrcCalculator {
    static calculateCRC(data: Uint8Array, start: number, end: number): number;
  }

  export const Profile: {
    version: { major: number; minor: number; patch: number; type: string };
    messages: Record<number, unknown>;
    types: Record<string, unknown>;
  };

  export const Utils: Record<string, unknown>;
}
