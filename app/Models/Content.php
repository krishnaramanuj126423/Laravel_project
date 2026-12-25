<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class Content extends Model
{
    use HasFactory;

    public const STATUS_DRAFT = 'draft';
    public const STATUS_IN_REVIEW = 'in_review';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_PUBLISHED = 'published';
    public const STATUS_ARCHIVED = 'archived';

    public const STATUSES = [
        self::STATUS_DRAFT => ['label' => 'Draft', 'tone' => 'slate'],
        self::STATUS_IN_REVIEW => ['label' => 'In Review', 'tone' => 'amber'],
        self::STATUS_APPROVED => ['label' => 'Approved', 'tone' => 'cyan'],
        self::STATUS_PUBLISHED => ['label' => 'Published', 'tone' => 'emerald'],
        self::STATUS_ARCHIVED => ['label' => 'Archived', 'tone' => 'rose'],
    ];

    public const TYPES = [
        'page' => 'Website Page',
        'article' => 'Editorial Article',
        'hero' => 'Hero Banner',
        'announcement' => 'Announcement',
        'guide' => 'Help Guide',
    ];

    public const GRADIENT_PRESETS = [
        'indigo-aurora' => [
            'label' => 'Indigo Aurora',
            'stops' => 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 45%, #06b6d4 100%)',
        ],
        'cyber-cyan' => [
            'label' => 'Cyber Cyan',
            'stops' => 'linear-gradient(135deg, #0891b2 0%, #2563eb 52%, #8b5cf6 100%)',
        ],
        'sunset-gold' => [
            'label' => 'Solaris Gold',
            'stops' => 'linear-gradient(135deg, #f59e0b 0%, #ef4444 52%, #db2777 100%)',
        ],
        'emerald-mist' => [
            'label' => 'Emerald Mist',
            'stops' => 'linear-gradient(135deg, #059669 0%, #0d9488 50%, #0284c7 100%)',
        ],
        'rose-quartz' => [
            'label' => 'Rose Prism',
            'stops' => 'linear-gradient(135deg, #ec4899 0%, #a855f7 50%, #6366f1 100%)',
        ],
        'midnight-violet' => [
            'label' => 'Obsidian Violet',
            'stops' => 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 50%, #0f766e 100%)',
        ],
    ];

    protected $fillable = [
        'category_id',
        'client_website_id',
        'author_id',
        'reviewed_by',
        'title',
        'slug',
        'subtitle',
        'content_type',
        'status',
        'excerpt',
        'body',
        'featured_image',
        'gradient_preset',
        'tags',
        'seo_title',
        'seo_description',
        'is_featured',
        'sort_order',
        'views_count',
        'read_time_minutes',
        'submitted_at',
        'approved_at',
        'published_at',
    ];

    protected $casts = [
        'is_featured' => 'boolean',
        'sort_order' => 'integer',
        'views_count' => 'integer',
        'read_time_minutes' => 'integer',
        'submitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'published_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (Content $content) {
            if (empty($content->slug)) {
                $content->slug = static::generateUniqueSlug($content->title);
            }
            $content->read_time_minutes = static::estimateReadTime($content->body ?? '');
        });

        static::updating(function (Content $content) {
            if ($content->isDirty('body')) {
                $content->read_time_minutes = static::estimateReadTime($content->body ?? '');
            }
        });
    }

    public static function generateUniqueSlug(string $title, ?int $ignoreId = null): string
    {
        $base = Str::slug($title) ?: 'content-item';
        $slug = $base;
        $counter = 2;

        while (static::query()
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->where('slug', $slug)
            ->exists()) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }

    public static function estimateReadTime(string $body): int
    {
        $words = str_word_count(strip_tags($body));
        return max(1, (int) ceil($words / 180));
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function clientWebsite(): BelongsTo
    {
        return $this->belongsTo(ClientWebsite::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function workflowLogs(): HasMany
    {
        return $this->hasMany(WorkflowLog::class)->latest();
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    public function scopeFeatured(Builder $query): Builder
    {
        return $query->where('is_featured', true);
    }

    public function scopeFilter(Builder $query, array $filters): Builder
    {
        return $query
            ->when($filters['search'] ?? null, function (Builder $q, string $search) {
                $q->where(function (Builder $sub) use ($search) {
                    $sub->where('title', 'like', "%{$search}%")
                        ->orWhere('subtitle', 'like', "%{$search}%")
                        ->orWhere('excerpt', 'like', "%{$search}%")
                        ->orWhere('tags', 'like', "%{$search}%")
                        ->orWhere('slug', 'like', "%{$search}%");
                });
            })
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($filters['category_id'] ?? null, fn (Builder $q, $catId) => $q->where('category_id', $catId))
            ->when($filters['client_website_id'] ?? null, fn (Builder $q, $siteId) => $q->where('client_website_id', $siteId))
            ->when($filters['content_type'] ?? null, fn (Builder $q, string $type) => $q->where('content_type', $type))
            ->when(isset($filters['featured']) && $filters['featured'] === '1', fn (Builder $q) => $q->where('is_featured', true));
    }

    public function getStatusMetaAttribute(): array
    {
        return self::STATUSES[$this->status] ?? ['label' => ucfirst($this->status), 'tone' => 'slate'];
    }

    public function getTypeLabelAttribute(): string
    {
        return self::TYPES[$this->content_type] ?? ucfirst($this->content_type);
    }

    public function getGradientCssAttribute(): string
    {
        return self::GRADIENT_PRESETS[$this->gradient_preset]['stops']
            ?? self::GRADIENT_PRESETS['indigo-aurora']['stops'];
    }

    public function getImageUrlAttribute(): ?string
    {
        if (! $this->featured_image) {
            return null;
        }

        if (Str::startsWith($this->featured_image, ['http://', 'https://'])) {
            return $this->featured_image;
        }

        return Storage::disk('public')->exists($this->featured_image)
            ? asset('storage/' . $this->featured_image)
            : null;
    }

    public function getTagListAttribute(): array
    {
        if (! $this->tags) {
            return [];
        }

        return array_values(array_filter(array_map('trim', explode(',', $this->tags))));
    }

    public function canTransitionTo(string $action): bool
    {
        return match ($action) {
            'submit' => in_array($this->status, [self::STATUS_DRAFT, self::STATUS_ARCHIVED], true),
            'approve' => in_array($this->status, [self::STATUS_IN_REVIEW, self::STATUS_DRAFT], true),
            'publish' => in_array($this->status, [self::STATUS_APPROVED, self::STATUS_IN_REVIEW, self::STATUS_DRAFT], true),
            'reject' => in_array($this->status, [self::STATUS_IN_REVIEW, self::STATUS_APPROVED], true),
            'archive' => $this->status !== self::STATUS_ARCHIVED,
            'restore' => $this->status === self::STATUS_ARCHIVED,
            default => false,
        };
    }
}
