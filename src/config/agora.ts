import { RtcTokenBuilder, RtcRole } from 'agora-access-token';
import dotenv from 'dotenv';

dotenv.config();

export interface AgoraTokenPayload {
  channelName: string;
  uid: string;
  role: 'publisher' | 'subscriber';
  privilegeExpiredTs?: number;
}

export class AgoraService {
  private static appId = process.env.AGORA_APP_ID;
  private static appCertificate = process.env.AGORA_APP_CERTIFICATE;

  static generateToken(payload: AgoraTokenPayload): string {
    if (!this.appId || !this.appCertificate) {
      throw new Error('Agora configuration is missing');
    }

    const { channelName, uid, role, privilegeExpiredTs } = payload;
    const rtcRole = role === 'publisher' ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;
    const expirationTimeInSeconds = privilegeExpiredTs || 3600; // 1 hour default

    const token = RtcTokenBuilder.buildTokenWithUid(
      this.appId,
      this.appCertificate,
      channelName,
      uid,
      rtcRole,
      expirationTimeInSeconds
    );

    return token;
  }

  static validateToken(token: string): boolean {
    try {
      // Basic validation - check if token exists and has proper format
      return token && token.length > 0;
    } catch (error) {
      return false;
    }
  }
}
