declare module "wasm-vips" {
  interface VipsImage {
    width: number;
    height: number;
    resize(scale: number): VipsImage;
    crop(left: number, top: number, width: number, height: number): VipsImage;
    copy(): VipsImage;
    jpegsaveBuffer(options?: { Q?: number }): Uint8Array;
    webpsaveBuffer(options?: { Q?: number }): Uint8Array;
    heifsaveBuffer(options?: { Q?: number }): Uint8Array;
    delete(): void;
  }

  interface VipsStatic {
    Image: {
      newFromBuffer(buffer: Uint8Array): VipsImage;
    };
  }

  const Vips: () => Promise<VipsStatic>;
  export default Vips;
}
