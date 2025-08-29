import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany, JoinColumn, Index } from 'typeorm';
import { User } from './User';
import { Message } from './Message';

export enum ConversationType {
  DIRECT = 'direct',
  GROUP = 'group'
}

export enum ConversationStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  BLOCKED = 'blocked'
}

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: ConversationType,
    default: ConversationType.DIRECT
  })
  type: ConversationType;

  @Column({
    type: 'enum',
    enum: ConversationStatus,
    default: ConversationStatus.ACTIVE
  })
  status: ConversationStatus;

  @Column({ length: 200, nullable: true })
  name: string; // For group conversations

  @Column({ length: 500, nullable: true })
  description: string; // For group conversations

  @Column({ length: 255, nullable: true })
  avatarUrl: string; // For group conversations

  @Column({ default: 0 })
  unreadCount1: number; // Unread messages for user1

  @Column({ default: 0 })
  unreadCount2: number; // Unread messages for user2

  @Column({ nullable: true })
  lastMessageAt: Date;

  @Column({ length: 1000, nullable: true })
  lastMessagePreview: string;

  @Column({ length: 36, nullable: true })
  lastMessageId: string;

  @Column({ default: false })
  isPinned1: boolean; // Pinned by user1

  @Column({ default: false })
  isPinned2: boolean; // Pinned by user2

  @Column({ default: false })
  isMuted1: boolean; // Muted by user1

  @Column({ default: false })
  isMuted2: boolean; // Muted by user2

  @Column({ nullable: true })
  archivedAt1: Date; // Archived by user1

  @Column({ nullable: true })
  archivedAt2: Date; // Archived by user2

  @Column({ nullable: true })
  blockedAt: Date;

  @Column({ length: 100, nullable: true })
  blockReason: string;

  @Column({ length: 36, nullable: true })
  blockedBy: string; // User ID who blocked

  @Column({ length: 1000, nullable: true })
  customSettings: string; // JSON string for custom settings

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => User, user => user.conversationsAsUser1)
  @JoinColumn({ name: 'user1Id' })
  user1: User;

  @Column()
  @Index()
  user1Id: string;

  @ManyToOne(() => User, user => user.conversationsAsUser2)
  @JoinColumn({ name: 'user2Id' })
  user2: User;

  @Column()
  @Index()
  user2Id: string;

  @OneToMany(() => Message, message => message.conversation)
  messages: Message[];

  // Helper methods
  isDirect(): boolean {
    return this.type === ConversationType.DIRECT;
  }

  isGroup(): boolean {
    return this.type === ConversationType.GROUP;
  }

  isActive(): boolean {
    return this.status === ConversationStatus.ACTIVE;
  }

  isArchived(): boolean {
    return this.status === ConversationStatus.ARCHIVED;
  }

  isBlocked(): boolean {
    return this.status === ConversationStatus.BLOCKED;
  }

  getUnreadCount(userId: string): number {
    if (this.user1Id === userId) {
      return this.unreadCount1;
    }
    if (this.user2Id === userId) {
      return this.unreadCount2;
    }
    return 0;
  }

  incrementUnreadCount(userId: string): void {
    if (this.user1Id === userId) {
      this.unreadCount1++;
    } else if (this.user2Id === userId) {
      this.unreadCount2++;
    }
  }

  resetUnreadCount(userId: string): void {
    if (this.user1Id === userId) {
      this.unreadCount1 = 0;
    } else if (this.user2Id === userId) {
      this.unreadCount2 = 0;
    }
  }

  isPinnedByUser(userId: string): boolean {
    if (this.user1Id === userId) {
      return this.isPinned1;
    }
    if (this.user2Id === userId) {
      return this.isPinned2;
    }
    return false;
  }

  isMutedByUser(userId: string): boolean {
    if (this.user1Id === userId) {
      return this.isMuted1;
    }
    if (this.user2Id === userId) {
      return this.isMuted2;
    }
    return false;
  }

  isArchivedByUser(userId: string): boolean {
    if (this.user1Id === userId) {
      return !!this.archivedAt1;
    }
    if (this.user2Id === userId) {
      return !!this.archivedAt2;
    }
    return false;
  }

  getOtherUserId(userId: string): string | null {
    if (this.user1Id === userId) {
      return this.user2Id;
    }
    if (this.user2Id === userId) {
      return this.user1Id;
    }
    return null;
  }

  canUserAccess(userId: string): boolean {
    return (this.user1Id === userId || this.user2Id === userId) && !this.isBlocked();
  }

  updateLastMessage(message: Message): void {
    this.lastMessageAt = new Date();
    this.lastMessagePreview = message.content?.substring(0, 100) || '';
    this.lastMessageId = message.id;
  }

  archiveByUser(userId: string): void {
    if (this.user1Id === userId) {
      this.archivedAt1 = new Date();
    } else if (this.user2Id === userId) {
      this.archivedAt2 = new Date();
    }
    
    if (this.archivedAt1 && this.archivedAt2) {
      this.status = ConversationStatus.ARCHIVED;
    }
  }

  unarchiveByUser(userId: string): void {
    if (this.user1Id === userId) {
      this.archivedAt1 = null;
    } else if (this.user2Id === userId) {
      this.archivedAt2 = null;
    }
    
    if (!this.archivedAt1 && !this.archivedAt2) {
      this.status = ConversationStatus.ACTIVE;
    }
  }
}
