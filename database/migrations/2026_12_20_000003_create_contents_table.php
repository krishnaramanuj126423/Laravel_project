<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained('categories')->cascadeOnDelete();
            $table->foreignId('author_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();

            $table->string('title', 180);
            $table->string('slug', 200)->unique();
            $table->string('subtitle', 240)->nullable();
            $table->string('content_type', 40)->default('page'); // page, article, hero, announcement, guide
            $table->string('status', 30)->default('draft'); // draft, in_review, approved, published, archived

            $table->text('excerpt')->nullable();
            $table->longText('body');
            $table->string('featured_image')->nullable();
            $table->string('gradient_preset', 40)->default('indigo-aurora');
            $table->string('tags', 255)->nullable();

            $table->string('seo_title', 180)->nullable();
            $table->string('seo_description', 320)->nullable();

            $table->boolean('is_featured')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->unsignedInteger('views_count')->default(0);
            $table->unsignedSmallInteger('read_time_minutes')->default(3);

            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'is_featured']);
            $table->index(['category_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contents');
    }
};
