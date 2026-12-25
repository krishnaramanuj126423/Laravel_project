<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class ClientWebsite extends Model
{
    use HasFactory;

    public const STATUSES = [
        'planning' => ['label' => 'Planning', 'tone' => 'slate'],
        'in_progress' => ['label' => 'In Build', 'tone' => 'amber'],
        'review' => ['label' => 'Client Review', 'tone' => 'cyan'],
        'live' => ['label' => 'Live', 'tone' => 'emerald'],
        'maintenance' => ['label' => 'Maintenance', 'tone' => 'indigo'],
    ];

    public const INDUSTRIES = [
        'SaaS & Technology',
        'Architecture & Real Estate',
        'Agency & Portfolio',
        'Restaurant & Cafe',
        'Healthcare & Wellness',
        'E-Commerce & Retail',
        'Education & Coaching',
        'Fitness & Studio',
        'Finance & Consulting',
        'Hospitality & Travel',
    ];

    protected $fillable = [
        'client_name',
        'website_name',
        'slug',
        'domain',
        'client_email',
        'industry',
        'status',
        'tech_stack',
        'brand_tone',
        'notes',
        'last_ai_prompt',
        'generated_html',
        'is_featured',
        'launched_at',
    ];

    protected $casts = [
        'is_featured' => 'boolean',
        'launched_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (ClientWebsite $site) {
            if (empty($site->slug)) {
                $site->slug = static::generateUniqueSlug($site->website_name ?: $site->client_name);
            }
        });
    }

    public static function generateUniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name) ?: 'client-site';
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

    public function contents(): HasMany
    {
        return $this->hasMany(Content::class);
    }

    public function aiGenerations(): HasMany
    {
        return $this->hasMany(AiGeneration::class)->latest();
    }

    public function getStatusMetaAttribute(): array
    {
        return self::STATUSES[$this->status] ?? ['label' => ucfirst($this->status), 'tone' => 'slate'];
    }

    public function getHasAiSiteAttribute(): bool
    {
        return ! empty(trim((string) $this->generated_html));
    }
}
