import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany, JoinColumn, Index } from 'typeorm';
import { User } from './User';
import { Comment } from './Comment';

export enum StreamStatus {
  SCHEDULED = 'scheduled',
  LIVE = 'live',
  ENDED = 'ended',
  CANCELLED = 'cancelled'
}

@Entity('streams')
export class Stream {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 100 })
  @Index()
  channelName: string;

  @Column({ length: 200 })
  title: string;

  @Column({ length: 1000, nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: StreamStatus,
    default: StreamStatus.SCHEDULED
  })
  status: StreamStatus;

  @Column({ length: 255, nullable: true })
  thumbnailUrl: string;

  @Column({ length: 255, nullable: true })
  streamKey: string;

  @Column({ default: 0 })
  viewerCount: number;

  @Column({ default: 0 })
  peakViewerCount: number;

  @Column({ default: 0 })
  likeCount: number;

  @Column({ default: 0 })
  commentCount: number;

  @Column({ nullable: true })
  scheduledStartTime: Date;

  @Column({ nullable: true })
  actualStartTime: Date;

  @Column({ nullable: true })
  endTime: Date;

  @Column({ default: 0 })
  duration: number; // in minutes

  @Column({ length: 100, nullable: true })
  category: string;

  @Column({ length: 500, nullable: true })
  tags: string; // JSON string of tags

  @Column({ default: false })
  isPrivate: boolean;

  @Column({ default: false })
  isAgeRestricted: boolean;

  @Column({ default: false })
  isFeatured: boolean;

  @Column({ default: 0 })
  streamQuality: number; // 0-5 scale

  @Column({ length: 255, nullable: true })
  recordingUrl: string;

  @Column({ length: 1000, nullable: true })
  streamNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => User, user => user.streams)
  @JoinColumn({ name: 'streamerId' })
  streamer: User;

  @Column()
  streamerId: string;

  @OneToMany(() => Comment, comment => comment.stream)
  comments: Comment[];

  // Helper methods
  isLive(): boolean {
    return this.status === StreamStatus.LIVE;
  }

  isEnded(): boolean {
    return this.status === StreamStatus.ENDED;
  }

  isScheduled(): boolean {
    return this.status === StreamStatus.SCHEDULED;
  }

  getDurationInMinutes(): number {
    if (this.actualStartTime && this.endTime) {
      return Math.floor((this.endTime.getTime() - this.actualStartTime.getTime()) / (1000 * 60));
    }
    return 0;
  }

  updateViewerCount(count: number): void {
    this.viewerCount = count;
    if (count > this.peakViewerCount) {
      this.peakViewerCount = count;
    }
  }

  startStream(): void {
    this.status = StreamStatus.LIVE;
    this.actualStartTime = new Date();
    this.viewerCount = 0;
    this.peakViewerCount = 0;
  }

  endStream(): void {
    this.status = StreamStatus.ENDED;
    this.endTime = new Date();
    this.duration = this.getDurationInMinutes();
  }
}
