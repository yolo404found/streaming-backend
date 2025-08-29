import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { User } from './User';
import { Conversation } from './Conversation';

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  FILE = 'file',
  SYSTEM = 'system'
}

export enum MessageStatus {
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
  FAILED = 'failed'
}

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 2000, nullable: true })
  content: string;

  @Column({
    type: 'enum',
    enum: MessageType,
    default: MessageType.TEXT
  })
  type: MessageType;

  @Column({
    type: 'enum',
    enum: MessageStatus,
    default: MessageStatus.SENT
  })
  status: MessageStatus;

  @Column({ length: 255, nullable: true })
  fileUrl: string;

  @Column({ length: 100, nullable: true })
  fileName: string;

  @Column({ length: 50, nullable: true })
  fileType: string;

  @Column({ default: 0 })
  fileSize: number; // in bytes

  @Column({ length: 500, nullable: true })
  thumbnailUrl: string;

  @Column({ default: false })
  isEdited: boolean;

  @Column({ default: false })
  isDeleted: boolean;

  @Column({ length: 2000, nullable: true })
  editedContent: string;

  @Column({ nullable: true })
  editedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  @Column({ length: 100, nullable: true })
  deleteReason: string;

  @Column({ nullable: true })
  deliveredAt: Date;

  @Column({ nullable: true })
  readAt: Date;

  @Column({ default: false })
  isPinned: boolean;

  @Column({ default: false })
  isForwarded: boolean;

  @Column({ length: 36, nullable: true })
  originalMessageId: string;

  @Column({ length: 1000, nullable: true })
  replyToMessage: string;

  @Column({ length: 36, nullable: true })
  replyToMessageId: string;

  @Column({ length: 50, nullable: true })
  userAgent: string;

  @Column({ length: 45, nullable: true })
  ipAddress: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => User, user => user.sentMessages)
  @JoinColumn({ name: 'senderId' })
  sender: User;

  @Column()
  @Index()
  senderId: string;

  @ManyToOne(() => User, user => user.receivedMessages)
  @JoinColumn({ name: 'receiverId' })
  receiver: User;

  @Column()
  @Index()
  receiverId: string;

  @ManyToOne(() => Conversation, conversation => conversation.messages)
  @JoinColumn({ name: 'conversationId' })
  conversation: Conversation;

  @Column()
  @Index()
  conversationId: string;

  // Helper methods
  isText(): boolean {
    return this.type === MessageType.TEXT;
  }

  isImage(): boolean {
    return this.type === MessageType.IMAGE;
  }

  isFile(): boolean {
    return this.type === MessageType.FILE;
  }

  isSystem(): boolean {
    return this.type === MessageType.SYSTEM;
  }

  canEdit(): boolean {
    return !this.isDeleted && this.type === MessageType.TEXT;
  }

  canDelete(): boolean {
    return !this.isDeleted;
  }

  softDelete(reason?: string): void {
    this.isDeleted = true;
    this.deletedAt = new Date();
    this.deleteReason = reason || 'User deleted';
  }

  edit(newContent: string): void {
    this.editedContent = this.content;
    this.content = newContent;
    this.isEdited = true;
    this.editedAt = new Date();
  }

  markAsDelivered(): void {
    this.status = MessageStatus.DELIVERED;
    this.deliveredAt = new Date();
  }

  markAsRead(): void {
    this.status = MessageStatus.READ;
    this.readAt = new Date();
  }

  markAsFailed(): void {
    this.status = MessageStatus.FAILED;
  }

  getDisplayContent(): string {
    if (this.isDeleted) {
      return 'This message was deleted';
    }
    if (this.isEdited) {
      return `${this.content} (edited)`;
    }
    return this.content || '';
  }

  isFromUser(userId: string): boolean {
    return this.senderId === userId;
  }

  isToUser(userId: string): boolean {
    return this.receiverId === userId;
  }
}
