/** PO delivery. WhatsApp and the mock ONDC call arrive with /api/orders/:id/send. */

export type SendPOInput = {
  orderId: string;
  /** Always the seeded distributor number; never taken from speech. */
  recipientNumber: string;
  pdf: Uint8Array;
  filename: string;
};

export type SendPOResult = {
  messageId: string;
};

export interface POSender {
  sendPO(input: SendPOInput): Promise<SendPOResult>;
}

export function mockPOSender(): POSender {
  return {
    async sendPO({ orderId }) {
      return { messageId: `mock-${orderId}` };
    },
  };
}
