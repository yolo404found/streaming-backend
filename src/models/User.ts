import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany, Index } from 'typeorm';
import { Stream } from './Stream';
import { Comment } from './Comment';
import { Message } from './Message';
import { Conversation } from './Conversation';

export enum UserRole {
  USER = 'user',
  STREAMER = 'streamer',
  ADMIN = 'admin',
  MODERATOR = 'moderator'
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 100 })
  @Index()
  email: string;

  @Column({ unique: true, length: 50 })
  @Index()
  username: string;

  @Column({ length: 255 })
  password: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.USER
  })
  role: UserRole;

  @Column({ length: 100, nullable: true })
  displayName: string;

  @Column({ length: 500, nullable: true })
  bio: string;

  @Column({ length: 255, nullable: true })
  avatarUrl: string;

  @Column({ length: 255, nullable: true })
  coverImageUrl: string;

  @Column({ default: false })
  isVerified: boolean;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: 0 })
  followersCount: number;

  @Column({ default: 0 })
  followingCount: number;

  @Column({ default: 0 })
  totalStreams: number;

  @Column({ default: 0 })
  totalStreamTime: number; // in minutes

  @Column({ nullable: true })
  lastLoginAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @OneToMany(() => Stream, stream => stream.streamer)
  streams: Stream[];

  @OneToMany(() => Comment, comment => comment.user)
  comments: Comment[];

  @OneToMany(() => Message, message => message.sender)
  sentMessages: Message[];

  @OneToMany(() => Message, message => message.receiver)
  receivedMessages: Message[];

  @OneToMany(() => Conversation, conversation => conversation.user1)
  conversationsAsUser1: Conversation[];

  @OneToMany(() => Conversation, conversation => conversation.user2)
  conversationsAsUser2: Conversation[];

  // Helper methods
  isStreamer(): boolean {
    return this.role === UserRole.STREAMER || this.role === UserRole.ADMIN;
  }

  isAdmin(): boolean {
    return this.role === UserRole.ADMIN;
  }

  isModerator(): boolean {
    return this.role === UserRole.MODERATOR || this.role === UserRole.ADMIN;
  }

  canStartStream(): boolean {
    return this.isStreamer() && this.isActive;
  }
}
