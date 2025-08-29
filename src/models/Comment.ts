import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany, JoinColumn, Index } from 'typeorm';
import { User } from './User';
import { Stream } from './Stream';

export enum CommentType {
  COMMENT = 'comment',
  REPLY = 'reply'
}

@Entity('comments')
export class Comment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 1000 })
  message: string;

  @Column({
    type: 'enum',
    enum: CommentType,
    default: CommentType.COMMENT
  })
  type: CommentType;

  @Column({ default: false })
  isEdited: boolean;

  @Column({ default: false })
  isDeleted: boolean;

  @Column({ default: 0 })
  likeCount: number;

  @Column({ default: 0 })
  replyCount: number;

  @Column({ default: 0 })
  reportCount: number;

  @Column({ length: 1000, nullable: true })
  editedMessage: string;

  @Column({ nullable: true })
  editedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  @Column({ length: 100, nullable: true })
  deleteReason: string;

  @Column({ default: false })
  isPinned: boolean;

  @Column({ default: false })
  isHighlighted: boolean;

  @Column({ length: 50, nullable: true })
  userAgent: string;

  @Column({ length: 45, nullable: true })
  ipAddress: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => User, user => user.comments)
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column()
  @Index()
  userId: string;

  @ManyToOne(() => Stream, stream => stream.comments)
  @JoinColumn({ name: 'streamId' })
  stream: Stream;

  @Column()
  @Index()
  streamId: string;

  @ManyToOne(() => Comment, comment => comment.replies, { nullable: true })
  @JoinColumn({ name: 'parentCommentId' })
  parentComment: Comment;

  @Column({ nullable: true })
  @Index()
  parentCommentId: string;

  @OneToMany(() => Comment, comment => comment.parentComment)
  replies: Comment[];

  // Helper methods
  isReply(): boolean {
    return this.type === CommentType.REPLY;
  }

  hasReplies(): boolean {
    return this.replyCount > 0;
  }

  canEdit(): boolean {
    return !this.isDeleted && !this.isEdited;
  }

  canDelete(): boolean {
    return !this.isDeleted;
  }

  softDelete(reason?: string): void {
    this.isDeleted = true;
    this.deletedAt = new Date();
    this.deleteReason = reason || 'User deleted';
  }

  edit(newMessage: string): void {
    this.editedMessage = this.message;
    this.message = newMessage;
    this.isEdited = true;
    this.editedAt = new Date();
  }

  incrementLikeCount(): void {
    this.likeCount++;
  }

  decrementLikeCount(): void {
    if (this.likeCount > 0) {
      this.likeCount--;
    }
  }

  incrementReplyCount(): void {
    this.replyCount++;
  }

  decrementReplyCount(): void {
    if (this.replyCount > 0) {
      this.replyCount--;
    }
  }
}
